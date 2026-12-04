// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'payout.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$Payout {

 int get id; PayoutType get type; String get minerId; String? get workerName; String get amount; String? get address; String? get transactionId; String? get blockHash; PayoutStatus get status; String get createdAt; String? get confirmedAt;
/// Create a copy of Payout
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$PayoutCopyWith<Payout> get copyWith => _$PayoutCopyWithImpl<Payout>(this as Payout, _$identity);

  /// Serializes this Payout to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is Payout&&(identical(other.id, id) || other.id == id)&&(identical(other.type, type) || other.type == type)&&(identical(other.minerId, minerId) || other.minerId == minerId)&&(identical(other.workerName, workerName) || other.workerName == workerName)&&(identical(other.amount, amount) || other.amount == amount)&&(identical(other.address, address) || other.address == address)&&(identical(other.transactionId, transactionId) || other.transactionId == transactionId)&&(identical(other.blockHash, blockHash) || other.blockHash == blockHash)&&(identical(other.status, status) || other.status == status)&&(identical(other.createdAt, createdAt) || other.createdAt == createdAt)&&(identical(other.confirmedAt, confirmedAt) || other.confirmedAt == confirmedAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,id,type,minerId,workerName,amount,address,transactionId,blockHash,status,createdAt,confirmedAt);

@override
String toString() {
  return 'Payout(id: $id, type: $type, minerId: $minerId, workerName: $workerName, amount: $amount, address: $address, transactionId: $transactionId, blockHash: $blockHash, status: $status, createdAt: $createdAt, confirmedAt: $confirmedAt)';
}


}

/// @nodoc
abstract mixin class $PayoutCopyWith<$Res>  {
  factory $PayoutCopyWith(Payout value, $Res Function(Payout) _then) = _$PayoutCopyWithImpl;
@useResult
$Res call({
 int id, PayoutType type, String minerId, String? workerName, String amount, String? address, String? transactionId, String? blockHash, PayoutStatus status, String createdAt, String? confirmedAt
});




}
/// @nodoc
class _$PayoutCopyWithImpl<$Res>
    implements $PayoutCopyWith<$Res> {
  _$PayoutCopyWithImpl(this._self, this._then);

  final Payout _self;
  final $Res Function(Payout) _then;

/// Create a copy of Payout
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? id = null,Object? type = null,Object? minerId = null,Object? workerName = freezed,Object? amount = null,Object? address = freezed,Object? transactionId = freezed,Object? blockHash = freezed,Object? status = null,Object? createdAt = null,Object? confirmedAt = freezed,}) {
  return _then(_self.copyWith(
id: null == id ? _self.id : id // ignore: cast_nullable_to_non_nullable
as int,type: null == type ? _self.type : type // ignore: cast_nullable_to_non_nullable
as PayoutType,minerId: null == minerId ? _self.minerId : minerId // ignore: cast_nullable_to_non_nullable
as String,workerName: freezed == workerName ? _self.workerName : workerName // ignore: cast_nullable_to_non_nullable
as String?,amount: null == amount ? _self.amount : amount // ignore: cast_nullable_to_non_nullable
as String,address: freezed == address ? _self.address : address // ignore: cast_nullable_to_non_nullable
as String?,transactionId: freezed == transactionId ? _self.transactionId : transactionId // ignore: cast_nullable_to_non_nullable
as String?,blockHash: freezed == blockHash ? _self.blockHash : blockHash // ignore: cast_nullable_to_non_nullable
as String?,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as PayoutStatus,createdAt: null == createdAt ? _self.createdAt : createdAt // ignore: cast_nullable_to_non_nullable
as String,confirmedAt: freezed == confirmedAt ? _self.confirmedAt : confirmedAt // ignore: cast_nullable_to_non_nullable
as String?,
  ));
}

}


/// Adds pattern-matching-related methods to [Payout].
extension PayoutPatterns on Payout {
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

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _Payout value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _Payout() when $default != null:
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

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _Payout value)  $default,){
final _that = this;
switch (_that) {
case _Payout():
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

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _Payout value)?  $default,){
final _that = this;
switch (_that) {
case _Payout() when $default != null:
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

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( int id,  PayoutType type,  String minerId,  String? workerName,  String amount,  String? address,  String? transactionId,  String? blockHash,  PayoutStatus status,  String createdAt,  String? confirmedAt)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _Payout() when $default != null:
return $default(_that.id,_that.type,_that.minerId,_that.workerName,_that.amount,_that.address,_that.transactionId,_that.blockHash,_that.status,_that.createdAt,_that.confirmedAt);case _:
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

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( int id,  PayoutType type,  String minerId,  String? workerName,  String amount,  String? address,  String? transactionId,  String? blockHash,  PayoutStatus status,  String createdAt,  String? confirmedAt)  $default,) {final _that = this;
switch (_that) {
case _Payout():
return $default(_that.id,_that.type,_that.minerId,_that.workerName,_that.amount,_that.address,_that.transactionId,_that.blockHash,_that.status,_that.createdAt,_that.confirmedAt);}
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

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( int id,  PayoutType type,  String minerId,  String? workerName,  String amount,  String? address,  String? transactionId,  String? blockHash,  PayoutStatus status,  String createdAt,  String? confirmedAt)?  $default,) {final _that = this;
switch (_that) {
case _Payout() when $default != null:
return $default(_that.id,_that.type,_that.minerId,_that.workerName,_that.amount,_that.address,_that.transactionId,_that.blockHash,_that.status,_that.createdAt,_that.confirmedAt);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _Payout extends Payout {
  const _Payout({required this.id, required this.type, required this.minerId, this.workerName, required this.amount, this.address, this.transactionId, this.blockHash, required this.status, required this.createdAt, this.confirmedAt}): super._();
  factory _Payout.fromJson(Map<String, dynamic> json) => _$PayoutFromJson(json);

@override final  int id;
@override final  PayoutType type;
@override final  String minerId;
@override final  String? workerName;
@override final  String amount;
@override final  String? address;
@override final  String? transactionId;
@override final  String? blockHash;
@override final  PayoutStatus status;
@override final  String createdAt;
@override final  String? confirmedAt;

/// Create a copy of Payout
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$PayoutCopyWith<_Payout> get copyWith => __$PayoutCopyWithImpl<_Payout>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$PayoutToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _Payout&&(identical(other.id, id) || other.id == id)&&(identical(other.type, type) || other.type == type)&&(identical(other.minerId, minerId) || other.minerId == minerId)&&(identical(other.workerName, workerName) || other.workerName == workerName)&&(identical(other.amount, amount) || other.amount == amount)&&(identical(other.address, address) || other.address == address)&&(identical(other.transactionId, transactionId) || other.transactionId == transactionId)&&(identical(other.blockHash, blockHash) || other.blockHash == blockHash)&&(identical(other.status, status) || other.status == status)&&(identical(other.createdAt, createdAt) || other.createdAt == createdAt)&&(identical(other.confirmedAt, confirmedAt) || other.confirmedAt == confirmedAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,id,type,minerId,workerName,amount,address,transactionId,blockHash,status,createdAt,confirmedAt);

@override
String toString() {
  return 'Payout(id: $id, type: $type, minerId: $minerId, workerName: $workerName, amount: $amount, address: $address, transactionId: $transactionId, blockHash: $blockHash, status: $status, createdAt: $createdAt, confirmedAt: $confirmedAt)';
}


}

/// @nodoc
abstract mixin class _$PayoutCopyWith<$Res> implements $PayoutCopyWith<$Res> {
  factory _$PayoutCopyWith(_Payout value, $Res Function(_Payout) _then) = __$PayoutCopyWithImpl;
@override @useResult
$Res call({
 int id, PayoutType type, String minerId, String? workerName, String amount, String? address, String? transactionId, String? blockHash, PayoutStatus status, String createdAt, String? confirmedAt
});




}
/// @nodoc
class __$PayoutCopyWithImpl<$Res>
    implements _$PayoutCopyWith<$Res> {
  __$PayoutCopyWithImpl(this._self, this._then);

  final _Payout _self;
  final $Res Function(_Payout) _then;

/// Create a copy of Payout
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? id = null,Object? type = null,Object? minerId = null,Object? workerName = freezed,Object? amount = null,Object? address = freezed,Object? transactionId = freezed,Object? blockHash = freezed,Object? status = null,Object? createdAt = null,Object? confirmedAt = freezed,}) {
  return _then(_Payout(
id: null == id ? _self.id : id // ignore: cast_nullable_to_non_nullable
as int,type: null == type ? _self.type : type // ignore: cast_nullable_to_non_nullable
as PayoutType,minerId: null == minerId ? _self.minerId : minerId // ignore: cast_nullable_to_non_nullable
as String,workerName: freezed == workerName ? _self.workerName : workerName // ignore: cast_nullable_to_non_nullable
as String?,amount: null == amount ? _self.amount : amount // ignore: cast_nullable_to_non_nullable
as String,address: freezed == address ? _self.address : address // ignore: cast_nullable_to_non_nullable
as String?,transactionId: freezed == transactionId ? _self.transactionId : transactionId // ignore: cast_nullable_to_non_nullable
as String?,blockHash: freezed == blockHash ? _self.blockHash : blockHash // ignore: cast_nullable_to_non_nullable
as String?,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as PayoutStatus,createdAt: null == createdAt ? _self.createdAt : createdAt // ignore: cast_nullable_to_non_nullable
as String,confirmedAt: freezed == confirmedAt ? _self.confirmedAt : confirmedAt // ignore: cast_nullable_to_non_nullable
as String?,
  ));
}


}

// dart format on
