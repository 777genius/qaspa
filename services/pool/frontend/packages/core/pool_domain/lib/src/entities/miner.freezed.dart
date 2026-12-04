// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'miner.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$Miner {

 String get id; String get workerName; String get balance; String get totalPaid; String get totalEarned; bool get isStealth; String? get payoutAddress; String get firstSeenAt; String? get lastShareAt; bool get isOnline; int get shares24h; int get blocksFound;
/// Create a copy of Miner
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$MinerCopyWith<Miner> get copyWith => _$MinerCopyWithImpl<Miner>(this as Miner, _$identity);

  /// Serializes this Miner to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is Miner&&(identical(other.id, id) || other.id == id)&&(identical(other.workerName, workerName) || other.workerName == workerName)&&(identical(other.balance, balance) || other.balance == balance)&&(identical(other.totalPaid, totalPaid) || other.totalPaid == totalPaid)&&(identical(other.totalEarned, totalEarned) || other.totalEarned == totalEarned)&&(identical(other.isStealth, isStealth) || other.isStealth == isStealth)&&(identical(other.payoutAddress, payoutAddress) || other.payoutAddress == payoutAddress)&&(identical(other.firstSeenAt, firstSeenAt) || other.firstSeenAt == firstSeenAt)&&(identical(other.lastShareAt, lastShareAt) || other.lastShareAt == lastShareAt)&&(identical(other.isOnline, isOnline) || other.isOnline == isOnline)&&(identical(other.shares24h, shares24h) || other.shares24h == shares24h)&&(identical(other.blocksFound, blocksFound) || other.blocksFound == blocksFound));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,id,workerName,balance,totalPaid,totalEarned,isStealth,payoutAddress,firstSeenAt,lastShareAt,isOnline,shares24h,blocksFound);

@override
String toString() {
  return 'Miner(id: $id, workerName: $workerName, balance: $balance, totalPaid: $totalPaid, totalEarned: $totalEarned, isStealth: $isStealth, payoutAddress: $payoutAddress, firstSeenAt: $firstSeenAt, lastShareAt: $lastShareAt, isOnline: $isOnline, shares24h: $shares24h, blocksFound: $blocksFound)';
}


}

/// @nodoc
abstract mixin class $MinerCopyWith<$Res>  {
  factory $MinerCopyWith(Miner value, $Res Function(Miner) _then) = _$MinerCopyWithImpl;
@useResult
$Res call({
 String id, String workerName, String balance, String totalPaid, String totalEarned, bool isStealth, String? payoutAddress, String firstSeenAt, String? lastShareAt, bool isOnline, int shares24h, int blocksFound
});




}
/// @nodoc
class _$MinerCopyWithImpl<$Res>
    implements $MinerCopyWith<$Res> {
  _$MinerCopyWithImpl(this._self, this._then);

  final Miner _self;
  final $Res Function(Miner) _then;

/// Create a copy of Miner
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? id = null,Object? workerName = null,Object? balance = null,Object? totalPaid = null,Object? totalEarned = null,Object? isStealth = null,Object? payoutAddress = freezed,Object? firstSeenAt = null,Object? lastShareAt = freezed,Object? isOnline = null,Object? shares24h = null,Object? blocksFound = null,}) {
  return _then(_self.copyWith(
id: null == id ? _self.id : id // ignore: cast_nullable_to_non_nullable
as String,workerName: null == workerName ? _self.workerName : workerName // ignore: cast_nullable_to_non_nullable
as String,balance: null == balance ? _self.balance : balance // ignore: cast_nullable_to_non_nullable
as String,totalPaid: null == totalPaid ? _self.totalPaid : totalPaid // ignore: cast_nullable_to_non_nullable
as String,totalEarned: null == totalEarned ? _self.totalEarned : totalEarned // ignore: cast_nullable_to_non_nullable
as String,isStealth: null == isStealth ? _self.isStealth : isStealth // ignore: cast_nullable_to_non_nullable
as bool,payoutAddress: freezed == payoutAddress ? _self.payoutAddress : payoutAddress // ignore: cast_nullable_to_non_nullable
as String?,firstSeenAt: null == firstSeenAt ? _self.firstSeenAt : firstSeenAt // ignore: cast_nullable_to_non_nullable
as String,lastShareAt: freezed == lastShareAt ? _self.lastShareAt : lastShareAt // ignore: cast_nullable_to_non_nullable
as String?,isOnline: null == isOnline ? _self.isOnline : isOnline // ignore: cast_nullable_to_non_nullable
as bool,shares24h: null == shares24h ? _self.shares24h : shares24h // ignore: cast_nullable_to_non_nullable
as int,blocksFound: null == blocksFound ? _self.blocksFound : blocksFound // ignore: cast_nullable_to_non_nullable
as int,
  ));
}

}


/// Adds pattern-matching-related methods to [Miner].
extension MinerPatterns on Miner {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _Miner value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _Miner() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _Miner value)  $default,){
final _that = this;
switch (_that) {
case _Miner():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _Miner value)?  $default,){
final _that = this;
switch (_that) {
case _Miner() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( String id,  String workerName,  String balance,  String totalPaid,  String totalEarned,  bool isStealth,  String? payoutAddress,  String firstSeenAt,  String? lastShareAt,  bool isOnline,  int shares24h,  int blocksFound)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _Miner() when $default != null:
return $default(_that.id,_that.workerName,_that.balance,_that.totalPaid,_that.totalEarned,_that.isStealth,_that.payoutAddress,_that.firstSeenAt,_that.lastShareAt,_that.isOnline,_that.shares24h,_that.blocksFound);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( String id,  String workerName,  String balance,  String totalPaid,  String totalEarned,  bool isStealth,  String? payoutAddress,  String firstSeenAt,  String? lastShareAt,  bool isOnline,  int shares24h,  int blocksFound)  $default,) {final _that = this;
switch (_that) {
case _Miner():
return $default(_that.id,_that.workerName,_that.balance,_that.totalPaid,_that.totalEarned,_that.isStealth,_that.payoutAddress,_that.firstSeenAt,_that.lastShareAt,_that.isOnline,_that.shares24h,_that.blocksFound);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( String id,  String workerName,  String balance,  String totalPaid,  String totalEarned,  bool isStealth,  String? payoutAddress,  String firstSeenAt,  String? lastShareAt,  bool isOnline,  int shares24h,  int blocksFound)?  $default,) {final _that = this;
switch (_that) {
case _Miner() when $default != null:
return $default(_that.id,_that.workerName,_that.balance,_that.totalPaid,_that.totalEarned,_that.isStealth,_that.payoutAddress,_that.firstSeenAt,_that.lastShareAt,_that.isOnline,_that.shares24h,_that.blocksFound);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _Miner extends Miner {
  const _Miner({required this.id, required this.workerName, required this.balance, required this.totalPaid, required this.totalEarned, required this.isStealth, this.payoutAddress, required this.firstSeenAt, this.lastShareAt, required this.isOnline, this.shares24h = 0, this.blocksFound = 0}): super._();
  factory _Miner.fromJson(Map<String, dynamic> json) => _$MinerFromJson(json);

@override final  String id;
@override final  String workerName;
@override final  String balance;
@override final  String totalPaid;
@override final  String totalEarned;
@override final  bool isStealth;
@override final  String? payoutAddress;
@override final  String firstSeenAt;
@override final  String? lastShareAt;
@override final  bool isOnline;
@override@JsonKey() final  int shares24h;
@override@JsonKey() final  int blocksFound;

/// Create a copy of Miner
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$MinerCopyWith<_Miner> get copyWith => __$MinerCopyWithImpl<_Miner>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$MinerToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _Miner&&(identical(other.id, id) || other.id == id)&&(identical(other.workerName, workerName) || other.workerName == workerName)&&(identical(other.balance, balance) || other.balance == balance)&&(identical(other.totalPaid, totalPaid) || other.totalPaid == totalPaid)&&(identical(other.totalEarned, totalEarned) || other.totalEarned == totalEarned)&&(identical(other.isStealth, isStealth) || other.isStealth == isStealth)&&(identical(other.payoutAddress, payoutAddress) || other.payoutAddress == payoutAddress)&&(identical(other.firstSeenAt, firstSeenAt) || other.firstSeenAt == firstSeenAt)&&(identical(other.lastShareAt, lastShareAt) || other.lastShareAt == lastShareAt)&&(identical(other.isOnline, isOnline) || other.isOnline == isOnline)&&(identical(other.shares24h, shares24h) || other.shares24h == shares24h)&&(identical(other.blocksFound, blocksFound) || other.blocksFound == blocksFound));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,id,workerName,balance,totalPaid,totalEarned,isStealth,payoutAddress,firstSeenAt,lastShareAt,isOnline,shares24h,blocksFound);

@override
String toString() {
  return 'Miner(id: $id, workerName: $workerName, balance: $balance, totalPaid: $totalPaid, totalEarned: $totalEarned, isStealth: $isStealth, payoutAddress: $payoutAddress, firstSeenAt: $firstSeenAt, lastShareAt: $lastShareAt, isOnline: $isOnline, shares24h: $shares24h, blocksFound: $blocksFound)';
}


}

/// @nodoc
abstract mixin class _$MinerCopyWith<$Res> implements $MinerCopyWith<$Res> {
  factory _$MinerCopyWith(_Miner value, $Res Function(_Miner) _then) = __$MinerCopyWithImpl;
@override @useResult
$Res call({
 String id, String workerName, String balance, String totalPaid, String totalEarned, bool isStealth, String? payoutAddress, String firstSeenAt, String? lastShareAt, bool isOnline, int shares24h, int blocksFound
});




}
/// @nodoc
class __$MinerCopyWithImpl<$Res>
    implements _$MinerCopyWith<$Res> {
  __$MinerCopyWithImpl(this._self, this._then);

  final _Miner _self;
  final $Res Function(_Miner) _then;

/// Create a copy of Miner
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? id = null,Object? workerName = null,Object? balance = null,Object? totalPaid = null,Object? totalEarned = null,Object? isStealth = null,Object? payoutAddress = freezed,Object? firstSeenAt = null,Object? lastShareAt = freezed,Object? isOnline = null,Object? shares24h = null,Object? blocksFound = null,}) {
  return _then(_Miner(
id: null == id ? _self.id : id // ignore: cast_nullable_to_non_nullable
as String,workerName: null == workerName ? _self.workerName : workerName // ignore: cast_nullable_to_non_nullable
as String,balance: null == balance ? _self.balance : balance // ignore: cast_nullable_to_non_nullable
as String,totalPaid: null == totalPaid ? _self.totalPaid : totalPaid // ignore: cast_nullable_to_non_nullable
as String,totalEarned: null == totalEarned ? _self.totalEarned : totalEarned // ignore: cast_nullable_to_non_nullable
as String,isStealth: null == isStealth ? _self.isStealth : isStealth // ignore: cast_nullable_to_non_nullable
as bool,payoutAddress: freezed == payoutAddress ? _self.payoutAddress : payoutAddress // ignore: cast_nullable_to_non_nullable
as String?,firstSeenAt: null == firstSeenAt ? _self.firstSeenAt : firstSeenAt // ignore: cast_nullable_to_non_nullable
as String,lastShareAt: freezed == lastShareAt ? _self.lastShareAt : lastShareAt // ignore: cast_nullable_to_non_nullable
as String?,isOnline: null == isOnline ? _self.isOnline : isOnline // ignore: cast_nullable_to_non_nullable
as bool,shares24h: null == shares24h ? _self.shares24h : shares24h // ignore: cast_nullable_to_non_nullable
as int,blocksFound: null == blocksFound ? _self.blocksFound : blocksFound // ignore: cast_nullable_to_non_nullable
as int,
  ));
}


}

// dart format on
